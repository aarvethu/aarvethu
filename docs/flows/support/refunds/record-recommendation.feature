@flow:SUP-REFUND-RECOMMEND @role:support @ui-verified
Feature: Record a refund recommendation
  As a support user I want to recommend a refund decision so that an admin can settle the refund.

  Background:
    Given I am signed in as a support user and I open the "Refund Queue" tab of the support console

  Scenario: Support user records a recommendation
    Then I see the student refund requests with "Student refund requests appear here." when there are items
    When I write a "Recommendation note"
    And I choose "Record"
    Then the recommendation is saved for the admin

  Scenario: No refund requests
    Then I see "No refund requests"

  Scenario: Save fails
    Given the recommendation cannot be saved
    Then I see the reason in a message
    And the request stays undecided
