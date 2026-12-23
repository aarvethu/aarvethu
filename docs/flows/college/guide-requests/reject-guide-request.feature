@flow:COLL-GUIDE-REQUEST-REJECT @role:college @ui-verified
Feature: Reject a guide request
  As a college partner I want to reject a guide request so that only guides I approve are listed as college-authorised.

  Background:
    Given I am signed in as a college partner and I open the "Guide Requests" tab of the college console

  Scenario: College rejects a guide
    When I choose "Reject" on a request
    Then I see "Decision saved."
    And the guide is no longer listed as awaiting my decision

  Scenario: Rejecting fails
    Given the request cannot be rejected
    Then I see the reason in a message
    And the request stays pending

  Scenario: Visitor who is not a college partner
    Given I am signed out
    When I open the "Guide Requests" tab
    Then I am asked to sign in as a college partner
