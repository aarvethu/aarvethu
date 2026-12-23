@flow:COLL-REVIEWS-VIEW @role:college @ui-verified
Feature: View college reviews
  As a college partner I want to read student reviews and my responses so that I can reply constructively.

  Background:
    Given I am signed in as a college partner and I open the "Reviews" tab of the college console

  Scenario: College sees reviews
    Then I see the student reviews with their ratings and text
    And under each review I see "College response:" when I have replied

  Scenario: No reviews yet
    Then I see "No reviews yet."

  Scenario: Review belongs to another college
    Given a review is for another college
    Then it is not shown in my Reviews tab
