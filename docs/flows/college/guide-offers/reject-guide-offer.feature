@flow:COLL-GUIDE-OFFER-REJECT @role:college @ui-verified
Feature: Reject a guide offer
  As a college partner I want to reject a fee concession proposed by a guide with a reason so that the guide understands why.

  Background:
    Given I am signed in as a college partner and I open the "Guide Offers" tab of the college console

  Scenario: College rejects an offer
    When I choose "Reject offer"
    Then a dialog opens asking for "Reason (required)"
    When I write a reason and confirm
    Then the offer becomes rejected
    And the guide sees it as "Rejected" in their offers

  Scenario: No reason is given
    When I try to confirm "Reject offer" without a reason
    Then the offer is not rejected
    And I see that the reason is required

  Scenario: Rejecting fails
    Given the offer cannot be rejected
    Then I see the reason in a message
    And the offer stays pending
