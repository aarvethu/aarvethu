@flow:COLL-GUIDE-REQUEST-APPROVE @role:college @ui-verified
Feature: Approve a guide request
  As a college partner I want to approve a guide who asks to be listed as college-authorised so that students can see they are approved.

  Background:
    Given I am signed in as a college partner and I open the "Guide Requests" tab of the college console

  Scenario: College approves a guide
    Then I see the pending requests with "Guide", "Department" and "Status"
    When I choose "Approve" on a guide
    Then I see "Decision saved."
    And the guide is shown as college-authorised

  Scenario: Nothing pending
    Then I see "Nothing pending" and "Guides who ask to be listed as college-authorised appear here."

  Scenario: Approving fails
    Given the request cannot be approved
    Then I see the reason in a message
    And the request stays pending
