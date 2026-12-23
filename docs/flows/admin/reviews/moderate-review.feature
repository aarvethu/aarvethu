@flow:ADM-REVIEWS-MODERATE @role:admin @ui-verified
Feature: Moderate a college review
  As a Super Admin I want to approve, hide or report student reviews so that the public reviews stay honest.

  Background:
    Given I am signed in as a Super Admin and I open the "Reviews" tab of the Admin console

  Scenario: Admin sees the reviews
    Then I see "Review moderation" with each review's college, text and status

  Scenario: Admin approves a review
    When I choose "Approve" on a review
    Then its status becomes "approved"
    And the review is shown on the college profile

  Scenario: Admin hides a review
    When I choose "Hide" on a review
    Then its status becomes "hidden"
    And the review is no longer shown publicly

  Scenario: Admin reports a review
    When I choose "Report" on a review
    Then its status becomes "reported"

  Scenario: No reviews yet
    Given no students have submitted reviews
    Then I see "No reviews submitted yet."
